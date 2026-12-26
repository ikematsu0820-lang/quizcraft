// 一時: 連想の出題中に司会の進行ボタンが金のままになる理由を調べる
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const W of [1280, 390]) {
    const ctx = await b.newContext({ viewport: { width: W, height: 900 } });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(() => { window.open = () => null; App.State.currentShowId = 'S'; App.Studio.quickStart({ title: 'T', config: { mode: 'buzz' }, questions: [{ type: 'assoc', q: 'これは何？', c: ['黄色い', '細長い', '猿が好き', '南国'], correct: ['バナナ'] }] }); });
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => App.State.currentRoomId);
    await h.evaluate((room) => { ['p0', 'p1'].forEach((k, i) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: 'テスト' + (i + 1), periodScore: 0, isAlive: true })); }, room);
    await h.waitForTimeout(800);
    for (let i = 0; i < 6; i++) { const s = await h.evaluate(() => App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(900); }
    const dump = (tag) => h.evaluate((tag) => {
      const v = document.getElementById('host-control-view'); const m = document.getElementById('console-btn-phase-main'); const hb = document.querySelector('#host-control-view .mans-hint-next');
      const cs = getComputedStyle(m);
      const rules = [];
      for (const sh of document.styleSheets) { let rs; try { rs = sh.cssRules; } catch (e) { continue; } const walk = (list) => { for (const r of list) { if (r.cssRules && !r.selectorText) { if (!r.media || matchMedia(r.media.mediaText).matches) walk(r.cssRules); continue; } if (r.selectorText && r.style && r.style.background) { try { if (m.matches(r.selectorText)) rules.push((sh.href || '').split('/').pop() + ' | ' + r.selectorText + ' | ' + r.style.background); } catch (e) { } } } }; walk(rs); }
      return `${tag} step=${App.Studio.currentStepId} view=[${v.className}] main=[${m.className}] text=${m.textContent.trim()} bg=${cs.backgroundColor} style=${m.getAttribute('style')} parentInView=${v.contains(m)} hint=${!!hb} hintBg=${hb ? getComputedStyle(hb).backgroundColor : ''}\n  ` + rules.join('\n  ');
    }, tag);
    console.log(W, await dump('直後'));
    await h.waitForTimeout(2500);
    console.log(W, await dump('2.5秒後'));
    await ctx.close();
  }
  await b.close();
})();
