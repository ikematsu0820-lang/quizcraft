// 確認用: 数字予想の配点（2026-12-29 持ち主）— 日付にしたら配点が「差で点」、配点は4つ横並び（1位だけ／近い順／差で点／司会）、
//   差で点の数え方「差で引く」（ぴったり◯点、ずれ1につき◯点引く・0点より下もある）、PCの作る画面にも「数字／日付」
const path = require('path'); const fs = require('fs');
const OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const APP = 'file://' + path.resolve(__dirname, '../../index.html');
const FAKEFB = path.resolve(__dirname, '../fakefb.js');
const { chromium } = require(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright');
(async () => {
  const b = await chromium.launch(fs.existsSync('/opt/pw-browsers/chromium') ? { executablePath: '/opt/pw-browsers/chromium' } : {});
  const out = [];
  // スマホ: 日付で配点が差で点 → ルールの配点
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const c = await ctx.newPage(); c.on('pageerror', e => console.log('ERR', e.message));
    await c.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await c.goto(APP); await c.waitForTimeout(800);
    await c.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
    await c.click('#select-type-view .type-select-card[data-type="num_group"]'); await c.waitForTimeout(900);
    const st0 = await c.evaluate(() => window.App.Data.currentConfig.scoreType);
    await c.evaluate(() => { document.querySelector('#cs-screen .cs-date-in').showPicker = () => {}; });
    await c.click('#cs-screen .cs-nkind button[data-k="date"]'); await c.waitForTimeout(300);
    const st1 = await c.evaluate(() => window.App.Data.currentConfig.scoreType);
    out.push(`auto ${st0}->${st1}`);
    // ルール: 一律に戻してから、配点の札を見る
    await c.evaluate(() => { window.App.Data.currentConfig.scoreType = 'uniform'; window.App.CreatorScript.pageOpen = false; });
    await c.click('#cs-screen .cs-eback'); await c.waitForTimeout(500);
    await c.click('#cs-screen .cs-dialbtn'); await c.waitForTimeout(300); await c.click('.cs-fab[data-sheet="rules"]'); await c.waitForTimeout(700); await c.evaluate(() => document.querySelectorAll('#creator-inline-rules .rp-sec-head[aria-expanded="false"]').forEach(x => x.click()));
    const tiles = await c.evaluate(() => [...document.querySelectorAll('[data-rp="scoreType"]')].filter(b => b.offsetParent).map(b => b.textContent.trim()).join('/'));
    out.push(`tiles ${tiles}`);
    await c.evaluate(() => [...document.querySelectorAll('[data-rp="scoreType"]')].find(b => b.dataset.val === 'diff').click()); await c.waitForTimeout(400);
    const modes = await c.evaluate(() => [...document.querySelectorAll('[data-rp="diffMode"]')].filter(b => b.offsetParent).map(b => b.textContent.trim() + (b.classList.contains('on') ? '*' : '')).join('/'));
    await c.evaluate(() => [...document.querySelectorAll('[data-rp="diffMode"]')].find(b => b.dataset.val === 'minus').click()); await c.waitForTimeout(400);
    const rows = await c.evaluate(() => `${document.querySelector('#rp-diff-exact') ? document.querySelector('#rp-diff-exact').value : '-'}/${document.querySelector('#rp-diff-rate') ? document.querySelector('#rp-diff-rate').value : '-'}/${window.App.Data.currentConfig.diffMode}`);
    out.push(`modes ${modes} | minus ${rows}`);
    await c.evaluate(() => document.querySelector('#rp-diff-rate')?.scrollIntoView({ block: 'center' })); await c.waitForTimeout(200);
    await c.screenshot({ path: `${OUT}/near-minus-rules.png` });
    await ctx.close();
  }
  // 遊ぶ: 差で引く（正解 3月15日、ぴったり10点・1日1点）
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await ctx.addInitScript({ path: FAKEFB });
    const h = await ctx.newPage(); h.on('pageerror', e => console.log('ERR', e.message));
    await ctx.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await h.goto(APP); await h.waitForTimeout(800);
    const conf = { mode: 'normal', nearPin: true, scoreType: 'diff', diffMode: 'minus', diffRate: 1, diffExact: 10 };
    await h.evaluate((c) => { window.open = () => null; window.__qcSkipZeroCheck = true; window.App.State.currentShowId = 'S'; window.App.Studio.quickStart({ title: 'T', config: c, questions: [{ type: 'free_written', q: 'この写真は何月何日？', correct: ['3月15日'] }] }); }, conf);
    await h.waitForTimeout(1200);
    const room = await h.evaluate(() => window.App.State.currentRoomId);
    await h.evaluate(([room, c]) => { window.__fakeDb.ref(`rooms/${room}/config`).update(c); Object.assign(window.App.Data.currentConfig, c); }, [room, conf]);
    await h.evaluate((room) => { const P = (k, n) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).set({ name: n, periodScore: 0 }); P('x0', '白井'); P('x1', '赤井'); P('x2', '青木'); P('x3', '黄田'); }, room); await h.waitForTimeout(400);
    for (let i = 0; i < 4; i++) { const s = await h.evaluate(() => window.App.Studio.currentStepId); if (s === 2) break; await h.evaluate(() => document.getElementById('console-btn-phase-main').click()); await h.waitForTimeout(400); }
    await h.evaluate((room) => { const t = Date.now(); const P = (k, a, d) => window.__fakeDb.ref(`rooms/${room}/players/${k}`).update({ lastAnswer: a, answerTime: t + d }); P('x0', '3月15日', 10); P('x1', '3月12日', 30); P('x2', '4月1日', 60); P('x3', '6月1日', 90); }, room);
    await h.waitForTimeout(1200); await h.evaluate(() => window.App.Studio.setStep(3)); await h.waitForTimeout(1500);
    await h.evaluate(() => window.App.Studio.setStep(4)); await h.waitForTimeout(400);
    await h.evaluate(() => window.App.Studio.setStep(5)); await h.waitForTimeout(800);
    const m = {}; Object.values(await h.evaluate((room) => window.__fakeDb._get(`rooms/${room}/players`), room)).forEach(p => { m[p.name] = p.periodScore || 0; });
    const desc = await h.evaluate((c) => { const RE = window.App.RuleEngine; return RE.describe ? '' : ''; }, conf);
    out.push(`pts ${m['白井']}/${m['赤井']}/${m['青木']}/${m['黄田']}`);
    await ctx.close();
  }
  // PC: 正解の欄の前に「数字／日付」
  {
    const ctx = await b.newContext({ viewport: { width: 1366, height: 820 } });
    await ctx.addInitScript({ path: FAKEFB });
    const d = await ctx.newPage(); d.on('pageerror', e => console.log('ERR', e.message));
    await d.route(/gstatic|googleapis\.com\/(?!css)|jsdelivr/, r => r.abort());
    await d.goto(APP); await d.waitForTimeout(800);
    await d.evaluate(() => { window.App.State.currentShowId = 'S'; window.App.Ui.showView(document.getElementById('select-type-view')); });
    await d.click('#select-type-view .type-select-card[data-type="num_group"]'); await d.waitForTimeout(900);
    const vis = (s) => d.evaluate((s) => { const e = document.querySelector(s); return !!(e && e.offsetParent); }, s);
    const pc0 = `${await vis('#cm-mode-slot .cr-nkind') ? '切替あり' : '切替なし'}/${await vis('#creator-outside-opts .cr-nnum') ? '欄' : '-'}`;
    await d.evaluate(() => { const di = document.querySelector('#creator-outside-opts .cr-ndate'); if (di) di.showPicker = () => {}; });
    await d.evaluate(() => document.querySelector('#cm-mode-slot .cr-nkind button[data-k="date"]')?.click()); await d.waitForTimeout(300);
    await d.evaluate(() => { const di = document.querySelector('#creator-outside-opts .cr-ndate'); di.value = '2026-03-15'; di.dispatchEvent(new Event('change', { bubbles: true })); }); await d.waitForTimeout(200);
    const pc1 = `${await vis('#creator-outside-opts .cr-nnum') ? '欄' : '-'}/${await vis('#creator-outside-opts .cr-ndate') ? 'カレンダー' : '-'}/${await d.evaluate(() => document.getElementById('creator-text-answer').value)}/${await d.evaluate(() => window.App.Data.currentConfig.scoreType)}/${await d.evaluate(() => { const t = document.querySelector('[data-rp="scoreType"].on'); return t ? t.textContent.trim() : '-'; })}`;
    await d.screenshot({ path: `${OUT}/near-minus-pc.png` });
    out.push(`pc ${pc0} -> ${pc1}`);
    await ctx.close();
  }
  console.log(out.join(' | '));
  await b.close();
})();
