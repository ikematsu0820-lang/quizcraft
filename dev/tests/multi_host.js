// 確認用: 多答の司会者の操作 — マスを押す＝正解（早押しも）、開いたマスは閉じない、全部開いたら終わる。判定は〇✕だけ
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(require('fs').existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  for (const mode of ['turn', 'buzz']) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate((mode) => { window.open = () => null; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: { mode, buzzWrongAction: 'next', buzzPenalty: 'none' }, questions: [{ type: 'multi_oral', q: '信号の色は？', correct: ['赤', '青', '黄'], c: ['赤', '青', '黄'], points: 2 }] }); }, mode);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate((room) => { ['たろう', 'はなこ'].forEach((n, i) => window.__fakeDb.ref(`rooms/${room}/players/p${i}`).set({ name: n, periodScore: 0, isAlive: true })); }, room);
    await h.waitForTimeout(500);
    for (let i = 0; i < 6; i++) {
      const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break;
      await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); else document.getElementById('console-btn-phase-main').click(); });
      await h.waitForTimeout(500);
    }
    console.log(mode, 'step', await h.evaluate(() => window.App.Studio.currentStepId));
    const score = () => h.evaluate((room) => ['p0', 'p1'].map(k => window.__fakeDb._get(`rooms/${room}/players/${k}/periodScore`)).join(','), room);
    const buzz = async (k) => { if (mode !== 'buzz') return; await h.evaluate(([room, k]) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).update({ buzzTime: Date.now(), buzzPressAt: Date.now(), lastResult: null }), [room, k]); await h.waitForTimeout(900); };
    await buzz('p0');
    if (mode === 'buzz') await h.screenshot({ path: `${OUT}/multi-host-${mode}.png` });
    const btns = await h.evaluate(() => [...document.querySelectorAll('#hc-judge .hc-judge-btns button')].map(x => x.textContent.trim()).join(''));
    await h.evaluate(() => window.App.Studio.toggleMultiAnswer(0)); await h.waitForTimeout(700);
    const s1 = await score();
    await h.evaluate(() => window.App.Studio.toggleMultiAnswer(0)); await h.waitForTimeout(300);
    const stillOpen = await h.evaluate(() => !!window.App.Studio.revealedMultiIndices[0]);
    await buzz('p1');
    await h.evaluate(() => window.App.Studio.toggleMultiAnswer(1)); await h.waitForTimeout(500);
    await buzz('p0');
    await h.evaluate(() => window.App.Studio.toggleMultiAnswer(2)); await h.waitForTimeout(1200);
    if (mode === 'turn') await h.screenshot({ path: `${OUT}/multi-host-${mode}.png` });
    console.log(mode, `btns=${btns} first=${s1} stillOpen=${stillOpen} final=${await score()} step=${await h.evaluate(() => window.App.Studio.currentStepId)}`);
    await ctx.close();
  }
  await b.close();
})();
