// 作業用の撮影: 手書きの多答（一覧）・時間内に何個でも（一覧）・1対多のマス目（口頭）を、作る画面・司会・解答者で撮る
//   TAG=now / new。写真は dev/tests/out/mw-<TAG>-<名前>.png。http で開く（python3 -m http.server 8765）
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = process.env.APP_URL || 'http://127.0.0.1:8765/index.html';
const TAG = process.env.TAG || 'now';
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
const A = ['赤', '緑', '青', '黄', '白', '黒'];
const CASES = {
  write: { conf: { mode: 'turn' }, q: { type: 'multi_written', q: '色の名前を答えて', c: A, correct: A, points: 1 } },
  keep: { conf: { mode: 'nominate', multiKeep: true, answerSec: 30 }, q: { type: 'multi_oral', q: '色の名前を答えて', c: A, correct: A, points: 1 } },
  grid: { conf: { mode: 'turn' }, q: { type: 'multi_oral', q: '色の名前を答えて', panel: true, panelSay: true, panels: A.map(a => ({ label: '', answer: a, pts: '' })), c: A, correct: A, design: { gridRows: 2, gridCols: 3 } } },
  gridw: { conf: { mode: 'turn' }, q: { type: 'multi_written', q: '色の名前を答えて', panel: true, panelSay: true, panels: A.map(a => ({ label: '', answer: a, pts: '' })), c: A, correct: A, design: { gridRows: 2, gridCols: 3 } } },
};
const only = (process.env.CASES || 'write,keep,grid').split(',');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const log = [];
  // 作る画面（スマホ・PC）: 手書きの多答
  for (const [dev, vp] of [['sp', { width: 393, height: 852, isMobile: true, hasTouch: true }], ['pc', { width: 1280, height: 800 }]]) {
    const { width, height, ...rest } = vp;
    const ctx = await b.newContext({ viewport: { width, height }, ...rest });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const c = await ctx.newPage(); c.on('pageerror', e => log.push('ERR ' + e.message));
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { App.State.currentShowId = 'S'; App.Creator.initWithType('multi_group'); });
    await c.waitForTimeout(500);
    await c.evaluate(() => [...document.querySelectorAll('button')].find(b => b.offsetParent && ['問題作成', '＋ 問題作成', '＋ 問題を追加'].includes(b.textContent.trim()))?.click());
    await c.waitForTimeout(700);
    await c.evaluate(() => { App.Creator.renderForm('multi_written', { type: 'multi_written', c: ['赤', '緑', '青'], correct: ['赤', '緑', '青'] }); document.getElementById('question-text').value = '色の名前を答えて'; });
    await c.waitForTimeout(700);
    await c.evaluate(() => { const e = document.getElementById('pb-style-tabs') || document.getElementById('question-text'); e?.scrollIntoView({ block: 'start' }); window.scrollBy(0, -80); });
    await c.screenshot({ path: `${OUT}/mw-${TAG}-make-write-${dev}.png`, fullPage: dev === 'sp' });
    log.push(`${dev} 作る 手書き: tabs=${await c.evaluate(() => [...document.querySelectorAll('#pb-style-tabs button')].map(b => b.textContent + (b.classList.contains('on') ? '*' : '')).join(' ') || 'なし')} 答え方=${await c.evaluate(() => [...document.querySelectorAll('#pb-say-seg button, #creator-opt-subtype option')].map(b => (b.textContent || '') + (b.classList?.contains('on') || b.selected ? '*' : '')).join(' ') || 'なし')}`);
    await ctx.close();
  }
  for (const name of only) {
    const { conf, q } = CASES[name];
    const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: path.resolve(__dirname, '../fakefb.js') });
    await ctx.addInitScript(() => { if (window !== window.parent) { window.firebase = window.parent.firebase; window.__fakeDb = window.parent.__fakeDb; } });
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    const h = await ctx.newPage();
    h.on('pageerror', e => log.push('ERR ' + e.message));
    await h.goto(APP); await h.waitForTimeout(800);
    await h.evaluate(([conf, q]) => { window.open = () => null; App.State.currentShowId = 'S'; App.State.reuseRoomId = 'TEST-1'; App.State.reuseQuiet = true; App.Studio.quickStart({ title: 'テスト', config: conf, questions: [q] }); App._showTestNavBar('TEST-1', 2); }, [conf, q]);
    await h.waitForTimeout(1500);
    const tab = async (t) => { await h.click(`#test-nav [data-tab="${t}"]`); await h.waitForTimeout(900); };
    const sub = async (i) => { await h.click(`#test-subnav [data-p="${i}"]`); await h.waitForTimeout(900); };
    await tab('player'); await sub(0); await sub(1); await h.waitForTimeout(1200);
    const pf = (i) => h.frames().filter(f => /autoName/.test(f.url()))[i];
    await tab('host');
    for (let i = 0; i < 8; i++) {
      const st = await h.evaluate(() => App.Studio.currentStepId);
      if (st === 2) break;
      await h.evaluate(() => { const ok = [...document.querySelectorAll('#turn-order-setup button')].find(x => /順番を確定/.test(x.textContent) && !x.disabled); if (ok) ok.click(); document.getElementById('console-btn-phase-main')?.click(); });
      await h.waitForTimeout(700);
    }
    // 指名: 1人目を指名
    await h.evaluate(() => { const n = [...document.querySelectorAll('#host-control-view button')].find(x => x.offsetParent && / を指名/.test(x.textContent)); if (n) n.click(); });
    await h.waitForTimeout(900);
    await h.screenshot({ path: `${OUT}/mw-${TAG}-${name}-host0.png` });
    // 書ける人を探して書く（手書きの時）
    await tab('player');
    let me = 0;
    for (const i of [0, 1]) { const ok = await pf(i).evaluate(() => /あなたの番/.test(document.body.innerText) || !!document.querySelector('.hw-canvas:not(.pl-hide)')); if (ok) { me = i; break; } }
    await sub(me);
    const cv = await pf(me).$('.hw-canvas');
    if (cv) {
      const bb = await cv.boundingBox();
      if (bb) { await h.mouse.move(bb.x + 40, bb.y + 40); await h.mouse.down(); await h.mouse.move(bb.x + 160, bb.y + 120, { steps: 6 }); await h.mouse.up(); }
      await h.screenshot({ path: `${OUT}/mw-${TAG}-${name}-player-write.png` });
      await pf(me).evaluate(() => [...document.querySelectorAll('#player-game-view button')].find(x => x.offsetParent && x.textContent === '送信')?.click());
      await h.waitForTimeout(1200);
    }
    await h.screenshot({ path: `${OUT}/mw-${TAG}-${name}-player.png` });
    await tab('host'); await h.waitForTimeout(800);
    await h.screenshot({ path: `${OUT}/mw-${TAG}-${name}-host.png` });
    log.push(`${name}: 司会の帯=${await h.evaluate(() => [...document.querySelectorAll('#trial-ov .tr-b, #host-control-view .studio-bottom-bar button')].filter(x => x.offsetParent).map(x => x.textContent.trim()).slice(0, 8).join('/'))} 画像=${await h.evaluate(() => document.querySelectorAll('#host-control-view img').length)}`);
    await ctx.close();
  }
  console.log(log.join('\n'));
  await b.close();
})();
