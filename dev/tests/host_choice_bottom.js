// 確認用: 選択式の司会者画面 — 最後の選択肢（D）が下の帯に隠れないか
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const SIZES = (process.env.SIZES || '390x844,375x667,1440x900,1280x720').split(',');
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
    await h.evaluate((LONG) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode: 'normal' }, questions: [{ type: 'choice', q: '日本でいちばん高い山はどれ？', c: (LONG ? ['富士山（静岡県・山梨県）', '北岳（山梨県南アルプス市）', '奥穂高岳（長野県・岐阜県）', '槍ヶ岳（長野県）', '赤石岳（静岡県・長野県）', '間ノ岳（山梨県・静岡県）'] : ['富士山', '北岳', '奥穂高岳', '間ノ岳']), correct: [0] }] }); }, !!process.env.LONG);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => window.__fakeDb.ref(`rooms/${room}/players/p0`).set({ name: 'たろう', periodScore: 0, isAlive: true }), room);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(500); }
    for (let st = 0; st < 3; st++) {
    await h.waitForTimeout(500);
    // 中身をいちばん下まで動かしてから見る（スクロールできる所はすべて）
    await h.evaluate(() => { document.querySelectorAll('#host-control-view, #host-control-view *').forEach(e => { if (e.scrollHeight > e.clientHeight + 2) e.scrollTop = e.scrollHeight; }); window.scrollTo(0, document.body.scrollHeight); });
    await h.waitForTimeout(300);
    const r = await h.evaluate(() => {
      const els = [...document.querySelectorAll('#host-control-view *')].filter(e => e.children.length === 0 && /間ノ岳/.test(e.textContent) && e.offsetParent);
      // 下に固定された帯（画面の下端に付いている物）
      const bars = [...document.querySelectorAll('#host-control-view *')].filter(e => { const cs = getComputedStyle(e); if (!['fixed', 'sticky'].includes(cs.position) || !e.offsetParent && cs.position !== 'fixed') return false; const rr = e.getBoundingClientRect(); return rr.height > 20 && rr.bottom >= innerHeight - 4 && rr.width > innerWidth * 0.5; });
      const top = bars.length ? Math.min(...bars.map(x => x.getBoundingClientRect().top)) : innerHeight;
      return els.map(e => { const rr = e.getBoundingClientRect(); const sc = e.closest('[style*=overflow], .simple-studio-main'); return `D: top=${Math.round(rr.top)} bottom=${Math.round(rr.bottom)} 帯の上端=${Math.round(top)} ${rr.bottom > top + 1 ? '隠れる' : '見える'}`; }).join(' / ') || 'Dなし';
    });
    console.log(sz, 'step', await h.evaluate(() => window.App.Studio.currentStepId), r);
      await h.screenshot({ path: `${OUT}/host-choice-${sz}-s${st}.png` });
      await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(700);
    }
    await h.screenshot({ path: `${OUT}/host-choice-${sz}.png` });
    await ctx.close();
  }
  await b.close();
})();
