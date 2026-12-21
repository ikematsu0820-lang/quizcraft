// 確認用: 書いて答える問題 — 司会者の判定は〇✕だけで、解答ボードが下の帯に隠れない。解答者は下があかず、多答の一覧が全部見える。待機の画面にセットの題名が無い
//   http で開く（python3 -m http.server 8765）。写真は dev/tests/out/written-*.png
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const CASES = {
  multi: { mode: 'turn', q: { type: 'multi_written', q: '光の三原色を答えて', c: ['赤', '緑', '青'], correct: ['赤', '緑', '青'], points: 1 } },
  free: { mode: 'normal', q: { type: 'free_written', q: '日本一高い山は？', correct: ['富士山'], points: 1 } },
  buzz: { mode: 'buzz', q: { type: 'free_written', q: '日本一高い山は？', correct: ['富士山'], points: 1 } },
};
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const res = [];
  for (const [name, { mode, q }] of Object.entries(CASES)) {
    const ctx = await b.newContext({ viewport: { width: 393, height: 760 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    // 解答者の枠も、司会者と同じ偽のデータベースを使う
    await ctx.addInitScript(() => { if (window !== window.parent) { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const h = await ctx.newPage();
    h.on('pageerror', e => console.log('ERR', e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([mode, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.State.reuseRoomId = 'TEST-1'; App.State.reuseQuiet = true; App.Studio.quickStart({ title: '題名テスト', config: { mode, periodTitle: '題名テスト' }, questions: [q] }); App._showTestNavBar('TEST-1', 2); }, [mode, q]);
    await h.waitForTimeout(1500);
    const tab = async (t) => { await h.click(`#test-nav [data-tab="${t}"]`); await h.waitForTimeout(900); };
    const sub = async (i) => { await h.click(`#test-subnav [data-p="${i}"]`); await h.waitForTimeout(900); };
    await tab('player'); await sub(0); await sub(1); await h.waitForTimeout(1500);
    const pf = (i) => h.frames().filter(f => /autoName/.test(f.url()))[i];
    const title = await pf(0).evaluate(() => document.getElementById('player-game-view').innerText.includes('題名テスト'));
    await h.screenshot({ path: `${OUT}/written-${name}-wait.png` });
    await tab('host');
    for (let i = 0; i < 8; i++) {
      if (await h.evaluate(() => App.Studio.currentStepId) === 2) break;
      await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); document.getElementById('console-btn-phase-main').click(); });
      await h.waitForTimeout(600);
    }
    if (q.type === 'multi_written') { await h.evaluate(() => App.Studio.toggleMultiAnswer(0)); await h.waitForTimeout(900); }
    await tab('player');
    // 書ける人（自分の番の人）を探す
    let me = 0; for (const i of [0, 1]) if (await pf(i).evaluate(() => { const c = document.querySelector('.hw-canvas'); const ic = document.getElementById('player-input-container'); return !!c && !ic.className.includes('pl-hide'); })) { me = i; if (mode !== 'turn' || await pf(i).evaluate(() => /あなたの番/.test(document.body.innerText))) break; }
    await sub(me); await h.screenshot({ path: `${OUT}/written-${name}-player.png` });
    const list = await pf(me).evaluate(() => { const g = document.querySelector('.player-multi-grid'); if (!g) return 'なし'; return g.scrollHeight <= g.clientHeight + 1 ? '全部' : '切れ'; });
    const pad = await pf(me).evaluate(() => parseInt(getComputedStyle(document.getElementById('player-game-view')).paddingBottom));
    const over = await pf(me).evaluate(() => { const b = document.getElementById('player-buzz-btn'), c = document.querySelector('.hw-canvas'); return b.offsetParent && c && c.offsetParent ? c.getBoundingClientRect().bottom > b.getBoundingClientRect().top : false; });
    const cv = await pf(me).$('.hw-canvas'); const bb = await cv.boundingBox();
    await h.mouse.move(bb.x + 40, bb.y + 40); await h.mouse.down(); await h.mouse.move(bb.x + 160, bb.y + 120, { steps: 6 }); await h.mouse.up();
    await pf(me).evaluate((mode) => { if (mode === 'buzz') document.getElementById('player-buzz-btn').click(); else [...document.querySelectorAll('#player-game-view button')].find(x => x.offsetParent && x.textContent === '送信').click(); }, mode);
    await h.waitForTimeout(1200);
    await tab('host');
    if (mode === 'normal') { await h.evaluate(() => { const c = document.querySelector('#console-player-horizontal-list > *'); c && c.click(); }); }
    await h.waitForTimeout(1500);
    await h.screenshot({ path: `${OUT}/written-${name}-host.png` });
    const host = await h.evaluate(() => {
      const j = document.getElementById('hc-judge');
      const img = document.querySelector('#console-answer-board img');
      const bar = document.querySelector('#host-control-view .studio-bottom-bar').getBoundingClientRect().top;
      const head = document.querySelector('#host-control-view .simple-studio-controls').getBoundingClientRect().bottom;
      const r = img && img.getBoundingClientRect();
      return `判定「${j.offsetParent ? j.innerText.replace(/\s+/g, '') : '-'}」 答え=${r ? (r.top >= head - 1 && r.bottom <= bar + 1 ? '見える' : '隠れる') : 'なし'}`;
    });
    res.push(`${name}: 題名=${title ? 'あり' : 'なし'} 一覧=${list} 空き=${pad > 100 ? '大' : '小'} 重なり=${over ? 'あり' : 'なし'} ${host}`);
    await ctx.close();
  }
  console.log(res.join(' | '));
  await b.close();
})();
