// 確認用: 最終結果の発表中の司会者の画面 — 最後の問題でなく、順位が出るか（3位→2位→1位）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SIZES = (process.env.SIZES || '390x844,1280x800').split(',');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const sz of SIZES) {
    const [w, hh] = sz.split('x').map(Number);
    const ctx = await b.newContext({ viewport: { width: w, height: hh } });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: 'Q', c: ['a', 'b'], correct: [0] }] }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => [['たろう', 3], ['はなこ', 5], ['じろう', 1], ['さくら', 0]].forEach(([n, sc], i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: sc, isAlive: true })), room);
    let shot = 0;
    for (let i = 0; i < 14; i++) {
      const st = await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/status/step`), room);
      if (st === 'final_ranking') {
        const board = await h.evaluate(() => { const b = document.getElementById('host-final-board'); return b && b.offsetParent ? b.innerText.replace(/\s+/g, ' ') : '(順位なし)'; });
        const qVisible = await h.evaluate(() => { const c = document.querySelector('.console-card-wrapper'); return !!(c && c.offsetParent); });
        const btn = await h.evaluate(() => (document.getElementById('btn-phase-main') || document.getElementById('console-btn-phase-main'))?.textContent.trim());
        console.log(sz, `ボタン「${btn}」`, '問題の欄:', qVisible ? '見える' : '隠れる', '|', board);
        await h.screenshot({ path: `${OUT}/host-final-${sz}-${shot++}.png` });
        if (/終える/.test(btn || '')) break;
      }
      await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(600);
      // 「最終結果へ」の後の確認などのダイアログは OK で閉じる
      await h.evaluate(() => { const d = document.querySelector('.app-dialog .ok, .qd-ok, [data-dialog-ok]'); d && d.click(); });
    }
    await ctx.close();
  }
  await b.close();
})();
