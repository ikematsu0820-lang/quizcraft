// 確認用: 連想の出題中、ヒントが残る間は司会の大きいボタン（正解を表示）を控えめにして「ヒントを開く」を主役に。
//   全部開いたら大きいボタンが金に戻る。ヒントのボタンはダブルクリックしても1つだけ開く（2026-12-25 確かめ直し C20）
const path = require('path'); const fs = require('fs');
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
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
    const color = () => h.evaluate(() => { const m = document.getElementById('console-btn-phase-main'); const bg = getComputedStyle(m).backgroundColor; return `${m.textContent.trim()}=${bg === 'rgb(201, 162, 74)' ? '金' : '控えめ'}`; });
    const opened = () => h.evaluate(() => Object.values(App.Studio.revealedMultiIndices || {}).filter(Boolean).length);
    const c1 = await color();
    const o0 = await opened();
    await h.locator('#host-control-view .mans-hint-next').dblclick(); await h.waitForTimeout(800);
    const o1 = await opened();
    const c2 = await color();
    await h.waitForTimeout(500);
    await h.locator('#host-control-view .mans-hint-next').click(); await h.waitForTimeout(800);
    const o2 = await opened();
    await h.evaluate(() => { [2, 3].forEach(i => App.Studio.toggleMultiAnswer(i)); App.Studio.renderUnifiedConsole(App.Data.players || {}); }); await h.waitForTimeout(800);
    out.push(`${W}: 出題中 ${c1} | ヒント ${o0}→${o1}（ダブルクリック）→${o2} | 1つ開いた後 ${c2} | 全部開いた後 ${await color()}`);
    await ctx.close();
  }
  console.log(out.join(' || '));
  await b.close();
})();
