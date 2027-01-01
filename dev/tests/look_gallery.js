// 確認用: 見た目の整理の前後を比べる — 主な画面をPCとスマホで撮る（TAG=before / after）
const path = require('path'); const fs = require('fs');
const TAG = process.env.TAG || 'now';
const OUT = path.join(__dirname, 'out', 'look-' + TAG); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SIZES = (process.env.SIZES || '1440x900,390x844').split(',');
const ONLY = process.env.ONLY ? process.env.ONLY.split(',') : null;
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const sz of SIZES) {
    const [w, h] = sz.split('x').map(Number);
    const dev = w < 600 ? 'sp' : (w < 1100 ? 'pcn' : 'pc');
    const open = async () => {
      const ctx = await b.newContext({ viewport: { width: w, height: h } });
      await ctx.addInitScript({ path: FAKEFB });
      const p = await ctx.newPage();
      p.on('pageerror', e => console.log('ERR', e.message));
      await p.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
      await p.goto(APP); await p.waitForTimeout(800);
      await p.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S';
        const db = window.__fakeDb;
        ['クイズ大会 第1回', '社内レク用', '並べ替えの練習'].forEach((t, i) => { db.ref(`saved_sets/S/k${i}`).set({ title: t, config: { mode: i ? 'normal' : 'buzz' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }], createdAt: Date.now() - i * 1e8 }); db.ref(`saved_sets_meta/S/k${i}`).set({ title: t, qCount: 1 + i, type: 'choice', createdAt: Date.now() - i * 1e8 }); });
      });
      return { ctx, p };
    };
    const shot = async (name, fn) => {
      if (ONLY && !ONLY.includes(name)) return;
      const { ctx, p } = await open();
      try { await fn(p); await p.waitForTimeout(500); if (process.env.DECO) await require(process.env.DECO)(p, dev + '-' + name); await p.screenshot({ path: `${OUT}/${dev}-${name}.png` }); }
      catch (e) { console.log('fail', name, e.message.split('\n')[0]); }
      await ctx.close();
    };
    await shot('menu', p => p.evaluate(() => window.App.Dashboard.enter ? window.App.Dashboard.enter() : window.App.Ui.showView(window.App.Ui.views.dashboard)));
    await shot('saved', async p => { await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(600); });
    await shot('sheet', async p => { await p.evaluate(() => window.App.Dashboard.openSavedItems()); await p.waitForTimeout(600); await p.evaluate(() => document.querySelector('.dash-list-item.item-type-set')?.click()); });
    await shot('type', p => p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)));
    await shot('preset', async p => { await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); });
    const creator = async p => { await p.evaluate(() => window.App.Ui.showView(window.App.Ui.views.selectType)); await p.evaluate(() => document.querySelector('#select-type-view .type-select-card[data-type="choice"]').click()); await p.waitForTimeout(400); await p.evaluate(() => document.querySelector('#ps-overlay .ps-go')?.click()); await p.waitForTimeout(800); };
    await shot('creator', creator);
    await shot('rules', async p => { await creator(p); await p.evaluate((sp) => { const M = window.App.CreatorMobile; if (sp && M && M.openSheet) M.openSheet('rules'); else window.App.Creator.toggleInlinePanel('rules'); document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()); }, w < 600); });
    await shot('design', async p => { await creator(p); await p.evaluate((sp) => { const M = window.App.CreatorMobile; if (sp && M && M.openSheet) M.openSheet('design'); else window.App.Creator.toggleInlinePanel('design'); }, w < 600); });
    const host = async (p, steps) => {
      await p.evaluate(() => window.App.Studio.quickStart({ title: 'クイズ大会 第1回', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山はどれ？', c: ['富士山', '北岳', '奥穂高岳', '間ノ岳'], correct: [0] }, { type: 'choice', q: 'Q2', c: ['a', 'b'], correct: [0] }] }));
      await p.waitForTimeout(1200);
      const room = await p.evaluate(() => window.App.State.currentRoomId);
      await p.evaluate((room) => [['たろう', 3], ['はなこ', 5], ['じろう', 1]].forEach(([n, sc], i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: sc, isAlive: true })), room);
      await p.waitForTimeout(400);
      for (let i = 0; i < steps; i++) { await p.evaluate(() => document.getElementById('console-btn-phase-main').click()); await p.waitForTimeout(500); }
      if (steps >= 2) await p.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).update({ lastAnswer: 0, answerTime: Date.now() }), room);
      // モニターの見本（別の窓の代わり）は試験では空なので隠す
      await p.evaluate(() => document.querySelectorAll('.qc-dialog-ov, .app-dialog-ov').forEach(e => e.remove()));
    };
    await shot('lobby', p => host(p, 0));
    await shot('host', p => host(p, 2));
  }
  await b.close();
})();
